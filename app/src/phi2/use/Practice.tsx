// Say and Use for any topic (/practice?topic=…&step=say|use). Say gives a situation and you speak. Use is whole sentences: catch
// the meaning, find the one you need by ear, build one from its words. Answer first, then rate.

import { useEffect, useMemo, useRef, useState } from 'react';
import { personColour } from '../../anim';
import { useApp } from '../../app/context';
import { Link, useRoute } from '../../app/router';
import type { PlayRequest } from '../../audio/sound';
import { PlayIcon } from '../../audio/SoundLayer';
import { SAY_TO } from '../../content/polite';
import type { Item, VoiceId } from '../../content/types';
import { myVoiceFor } from '../../core/settings';
import { Six } from '../../engine/grade';
import { useKeys } from '../../input/keys';
import { clipVoices, listenForm, sayTarget, VOICE_WHO, voiceFor } from '../../screens/learn/parts/common';
import { Face } from '../../street/parts/Face';
import { FitText } from '../../ui/FitText';
import { Label, Screen, TopBar } from '../../ui/kit';
import { ThaiLine } from '../../ui/ThaiLine';
import { CUES, sayRound } from '../say/cues';
import { SayRun, type SpokenCue } from '../say/SayRun';
import { earlierRefs, topicById, type TopicStep } from '../session';
import { Bubble, Next, Rate, Replay, Shell, useMeet, useVoice, type Mark } from '../stall/parts';
import { GRID } from '../grid.data';
import { StepDone } from '../StepDone';
import { builds, useRound, type Tile, type UseStep, type UseWord } from './rounds';

export default function Practice() {
  const { query } = useRoute();
  const topic = topicById(query.get('topic'));
  const step = query.get('step') === 'use' ? 'use' : 'say';
  const [run, setRun] = useState(0);
  if (!topic) {
    return (
      <Screen top={<TopBar mid="Practice" parent="/path" />} narrow>
        <h1 className="h-l" style={{ margin: '16px 0 12px' }}>Not here</h1>
        <Link to="/path" className="pill" style={{ alignSelf: 'flex-start', textDecoration: 'none' }}>Path</Link>
      </Screen>
    );
  }
  const ts: TopicStep = { topic, step };
  const again = () => setRun((n) => n + 1);
  const key = `${topic.id}:${step}:${run}`;
  return step === 'say' ? <SayStep key={key} ts={ts} again={again} /> : <UseStepRun key={key} ts={ts} again={again} />;
}

const cap = (s: string) => s[0].toUpperCase() + s.slice(1);

/** The items a topic may use: 18+ words only when the setting is on. */
function useItems() {
  const { content, settings } = useApp();
  return (refs: Iterable<string>) => [...refs].map((r) => (r.startsWith('item:') ? content.item(r) : undefined)).filter((i): i is Item => !!i && (settings.adult || !i.adult));
}

// ---------- Say ----------

function SayStep({ ts, again }: { ts: TopicStep; again: () => void }) {
  const { engine, content, settings } = useApp();
  const items = useItems();
  const meet = useMeet();
  const f = settings.identity === 'f';
  const mine = myVoiceFor(settings);
  const [cues] = useState((): SpokenCue[] => {
    const own = items(ts.topic.refs).filter((i) => !i.speaker || i.speaker === settings.identity);
    const round = sayRound(ts.topic.id, own, { met: (id) => engine.isIntroduced(`item:${id}`), strength: (id) => engine.strengthOf(`item:${id}`) });
    return round.map((c): SpokenCue => {
      const it = content.item(`item:${c.id}`)!;
      const ref = `item:${it.id}`;
      const fresh = !engine.isIntroduced(ref);
      // a written situation or a whole sentence is said to somebody; a word on its own only when it is that kind of phrase
      const toSomeone = c.say === 'example' || SAY_TO.has(it.id) || !!CUES[ts.topic.id]?.some((x) => x.id === c.id && x.scene === c.scene);
      if (c.say === 'example' && it.example) {
        const s = it.example.forms?.[f ? 'f' : 'm'] ?? it.example;
        const target = { ref: `line:example.${it.id}`, thai: s.thai, roman: s.roman, en: c.cue };
        return { toSomeone, scene: c.scene, cue: c.cue, ref, fresh, target, model: { ref: target.ref, thai: s.thai, roman: s.roman, voice: mine, speaker: 'You, modelled' } };
      }
      const target = { ...sayTarget(it, settings.identity), en: c.cue };
      return { toSomeone, scene: c.scene, cue: c.cue, ref, fresh, target, model: { ref, thai: target.thai, roman: target.roman, tones: target.tones, voice: voiceFor(it, mine), speaker: 'You, modelled' } };
    });
  });
  const who = ts.topic.id.length % 2 ? 'nok' : 'ton';
  return (
    <SayRun ts={ts} parent={`/topic/${ts.topic.id}`} title={`${ts.topic.title} · Say`} cues={cues} source="say" again={again} onMet={(ref) => meet(ref.slice(5))}
      face={(s) => <Face who={who} colour={personColour(who)} clarity={1} speaking={s.speaking} tones={s.tones} expression={s.expression} cue={s.cue} className="stall-lek" />} />
  );
}

// ---------- Use ----------

function UseStepRun({ ts, again }: { ts: TopicStep; again: () => void }) {
  const { engine, store, content, settings, sound } = useApp();
  const items = useItems();
  const meet = useMeet();
  const { play, speaking, tones } = useVoice();
  const f = settings.identity === 'f';
  /** An item with its example in the learner's own form. */
  const word = (i: Item): UseWord => ({ id: i.id, thai: i.thai, roman: i.roman, en: i.en, example: i.example && { ...i.example, ...(i.example.forms?.[f ? 'f' : 'm'] ?? {}) } });
  const [queue, setQueue] = useState<UseStep[]>(() => {
    const own = items(ts.topic.refs).filter((i) => !i.speaker || i.speaker === settings.identity).map(word);
    const pool = items(GRID.topics.filter((t) => t.level <= Math.max(2, ts.topic.level)).flatMap((t) => t.refs)).filter((i) => !i.speaker || i.speaker === settings.identity).map(word);
    return useRound(own, items(earlierRefs(store, ts.topic)).map(word), pool, { met: (id) => engine.isIntroduced(`item:${id}`), strength: (id) => engine.strengthOf(`item:${id}`) });
  });
  const [first] = useState(() => queue.filter((x) => x.t === 'q').length);
  const [at, setAt] = useState(0);
  const [right, setRight] = useState(0);
  const [ans, setAns] = useState<{ ok: boolean; pick: string } | null>(null);
  const [row, setRow] = useState<number[]>([]);
  const [heard, setHeard] = useState<string | null>(null);
  const replays = useRef(0);
  const t0 = useRef(0);
  const ms = useRef(0);
  const step = queue[at];

  // sentences are recorded in one woman's and one man's voice; they take turns
  const voice: VoiceId = at % 2 ? 'm1' : 'f1';
  const w = useMemo(() => (step ? word(content.item(`item:${step.t === 'look' ? step.id : step.q.id}`)!) : null), [at, content]); // eslint-disable-line react-hooks/exhaustive-deps
  const sentence = (id: string): PlayRequest => {
    const s = word(content.item(`item:${id}`)!).example!;
    return { ref: `line:example.${id}`, thai: s.thai, roman: s.roman, en: s.en, voice };
  };
  const say = async (id: string, slow = false) => {
    setHeard(id);
    await play({ ...sentence(id), speed: slow ? 'slow' : 'normal' }, true);
    setHeard((h) => (h === id ? null : h));
  };
  const lookVoice = (id: string) => { const it = content.item(`item:${id}`)!; return listenForm(it, clipVoices(it)[at % Math.max(1, clipVoices(it).length)] ?? 'f1'); };
  useEffect(() => {
    if (!step) return;
    setAns(null); setRow([]); setHeard(null);
    replays.current = 0;
    t0.current = performance.now();
    const t = setTimeout(() => {
      if (step.t === 'look') void play(lookVoice(step.id), true);
      else if (step.q.kind === 'gist') void say(step.q.id);
    }, 350);
    return () => { clearTimeout(t); sound.stop(); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [at]);

  if (!step || !w) return <StepDone ts={ts} score={right / Math.max(1, first)} answered={first} onAgain={again} />;

  const hear = (slow: boolean) => {
    if (step.t === 'look') { void play({ ...lookVoice(step.id), speed: slow ? 'slow' : 'normal' }, true); return; }
    if (!ans) replays.current++;
    void say(step.q.id, slow);
  };
  // the answer goes with its question: left for the effect, the next one would be drawn once with this one's answer
  const go = () => { setAns(null); setRow([]); setHeard(null); setAt((n) => n + 1); };
  const who = step.t === 'look' ? VOICE_WHO[lookVoice(step.id).voice ?? 'f1'] : VOICE_WHO[voice];
  const face = <Face key={who} who={who} colour={personColour(who)} clarity={1} speaking={speaking} tones={tones} expression={ans ? (ans.ok ? 'smile' : 'puzzled') : 'neutral'} cue={at} className="stall-lek" />;
  const frame = { title: `${ts.topic.title} · Use`, parent: `/topic/${ts.topic.id}`, n: at, total: queue.length, face };

  if (step.t === 'look') {
    const l = lookVoice(step.id);
    return (
      <Shell {...frame} className="look" right="New word" foot={<Next onNext={() => { meet(step.id); go(); }} note="It comes up in a sentence next." label="Got it" />}>
        <div className="stall-look">
          <FitText className="thai-xl" lang="th" min={24}><ThaiLine thai={l.thai} /></FitText>
          <FitText className="roman" min={12}>{l.roman ?? ''}</FitText>
          <FitText className="h-m" min={16}>{w.en}</FitText>
          <Replay onPlay={hear} />
        </div>
      </Shell>
    );
  }

  const q = step.q;
  const ref = `item:${q.id}`;
  const ex = w.example!;
  const log = (ok: boolean, own?: Six, pick?: string) => engine.answer({
    ref, skill: q.kind === 'build' ? 'say' : 'hear', source: step.retry ? 'use:retry' : 'use', correct: ok, replays: replays.current, ms: Math.round(ms.current),
    // tiles are easier than saying it from nothing, so building one is never scored above Good
    own: own != null && q.kind === 'build' ? (Math.min(own, Six.Good) as Six) : own,
    confusedWith: !ok && q.kind !== 'build' && pick ? `item:${pick}` : undefined, data: { kind: q.kind },
  });
  const answer = (ok: boolean, pick: string) => {
    if (ans) return;
    ms.current = performance.now() - t0.current;
    setAns({ ok, pick });
    if (ok && !step.retry) setRight((n) => n + 1);
    if (!ok) {
      log(false, undefined, pick);
      if (!step.retry) setQueue((qs) => [...qs, { t: 'q', q, retry: true }]);
    }
    if (q.kind !== 'gist') void say(q.id);
  };
  const mark = (id: string): Mark => (!ans ? '' : id === q.id ? 'right' : ans.pick === id ? 'wrong' : '');
  const RIGHT = { gist: 'What was said', fit: 'Find the line', build: 'Build it' };

  return (
    <Shell {...frame} right={step.retry ? 'Second look' : RIGHT[q.kind]}
      foot={ans ? (ans.ok ? <Rate label="Right. How did that feel?" onRate={(s) => { log(true, s); go(); }} /> : <Next onNext={go} note={step.retry ? 'It comes back in your next review.' : 'Not quite. It comes round again before the end.'} />)
        : q.kind === 'gist' ? <Replay onPlay={hear} /> : null}>
      {q.kind === 'gist' || ans ? (
        <Bubble say={{ who: cap(who), thai: ex.thai, roman: ex.roman, en: ex.en }} open={!!ans} hidden="What was said?" />
      ) : (
        <div className="stall-cue use-cue">
          <Label>{q.kind === 'fit' ? 'Play each one. Which says this?' : 'Put it in Thai order'}</Label>
          <h1 className="h-m">{ex.en}</h1>
        </div>
      )}
      {q.kind === 'gist' && <Gists ids={q.options} text={(id) => word(content.item(`item:${id}`)!).example!.en} mark={mark} disabled={!!ans} onPick={(id) => answer(id === q.id, id)} />}
      {q.kind === 'fit' && (
        <Fits ids={q.options} heard={heard} mark={mark} answered={!!ans} text={(id) => word(content.item(`item:${id}`)!).example!}
          onPlay={(id) => void say(id)} onPick={(id) => answer(id === q.id, id)} />
      )}
      {q.kind === 'build' && !ans && (
        <Build tiles={q.tiles} row={row} size={q.answer.length} onChange={setRow}
          onCheck={() => answer(builds(q.answer.map((n) => q.tiles.find((t) => t.key === n)!.thai), row.map((n) => q.tiles.find((t) => t.key === n)!.thai)), '')} />
      )}
      {q.kind === 'build' && ans && !ans.ok && (
        <p className="small use-yours">You built: {row.map((n) => q.tiles.find((t) => t.key === n)!.roman).join(' ')}</p>
      )}
      {ans && q.kind === 'build' && <Replay onPlay={hear} />}
    </Shell>
  );
}

function Gists({ ids, text, mark, disabled, onPick }: { ids: string[]; text: (id: string) => string; mark: (id: string) => Mark; disabled: boolean; onPick: (id: string) => void }) {
  useKeys((a) => { if (a.type === 'rate' && a.n <= ids.length) { onPick(ids[a.n - 1]); return true; } }, !disabled);
  return (
    <div className="stall-opts">
      {ids.map((id) => <button key={id} type="button" className={`stall-opt ${mark(id)}`} disabled={disabled} onClick={() => onPick(id)}>{cap(text(id))}</button>)}
    </div>
  );
}

/** Three sentences known only by their sound: play them, then choose. */
function Fits({ ids, heard, mark, answered, text, onPlay, onPick }: { ids: string[]; heard: string | null; mark: (id: string) => Mark; answered: boolean; text: (id: string) => { thai: string; roman: string; en: string }; onPlay: (id: string) => void; onPick: (id: string) => void }) {
  const [tried, setTried] = useState<string[]>([]);
  const touch = (id: string) => { setTried((t) => (t.includes(id) ? t : [...t, id])); onPlay(id); };
  useKeys((a) => { if (a.type === 'rate' && a.n <= ids.length) { touch(ids[a.n - 1]); return true; } }, !answered);
  return (
    <div className="stall-lines use-fits">
      {ids.map((id, i) => (
        <div key={id} className={`use-fit ${mark(id)} ${heard === id ? 'live' : ''}`}>
          <button type="button" className="use-play" onClick={() => touch(id)} aria-label={`Play sentence ${i + 1}`}><PlayIcon size={15} /></button>
          {answered ? (
            <span className="use-text"><span className="roman">{text(id).roman}</span><span className="small">{text(id).en}</span></span>
          ) : (
            <>
              <span className="use-wave" aria-hidden="true">{Array.from({ length: 14 }, (_, n) => <i key={n} style={{ animationDelay: `${n * 60}ms` }} />)}</span>
              <button type="button" className="pill small" disabled={!tried.includes(id)} onClick={() => onPick(id)} aria-label={`Sentence ${i + 1} is the one`}>This one</button>
            </>
          )}
        </div>
      ))}
    </div>
  );
}

function Build({ tiles, row, size, onChange, onCheck }: { tiles: Tile[]; row: number[]; size: number; onChange: (r: number[]) => void; onCheck: () => void }) {
  const get = (k: number) => tiles.find((t) => t.key === k)!;
  const add = (k: number) => { if (!row.includes(k)) onChange([...row, k]); };
  useKeys((a) => {
    if (a.type === 'rate' && a.n <= tiles.length) { add(tiles[a.n - 1].key); return true; }
    if (a.type === 'confirm' && row.length) { onCheck(); return true; }
  });
  return (
    <>
      <div className="use-row" aria-label="Your sentence">
        {row.map((k) => <TileButton key={k} t={get(k)} onClick={() => onChange(row.filter((x) => x !== k))} label="Take out" />)}
        {row.length < size && Array.from({ length: size - row.length }, (_, i) => <i key={i} className="use-slot" aria-hidden="true" />)}
      </div>
      <div className="use-tiles">
        {tiles.map((t) => <TileButton key={t.key} t={t} used={row.includes(t.key)} onClick={() => add(t.key)} label="Add" />)}
      </div>
      <button type="button" className="pill solid big wide" disabled={row.length < 2} onClick={onCheck}>Check</button>
    </>
  );
}
function TileButton({ t, used, onClick, label }: { t: Tile; used?: boolean; onClick: () => void; label: string }) {
  return (
    <button type="button" className="use-tile" disabled={used} onClick={onClick} aria-label={`${label} ${t.roman}`}>
      <span className="thai" lang="th">{t.thai}</span><span className="roman">{t.roman}</span>
    </button>
  );
}
